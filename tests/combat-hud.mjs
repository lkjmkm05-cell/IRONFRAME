import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {blips,reach} from '../dist/v2/duel/radar.js'
import {dodge,fitPlate,fireGauge,status} from '../dist/v2/duel/hud.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' '+b)
const unit={slot:0,hp:650,x:10,z:20},foe=(x,z,slot=1)=>({slot,hp:650,x,z})
const facing=(u,e)=>Math.atan2(e.x-u.x,u.z-e.z)
test('the radar puts the faced enemy straight ahead, whatever the direction',()=>{
  for(const [x,z] of [[10,-40],[70,20],[10,80],[-50,-40]]){
    const enemy=foe(x,z),[b]=blips({unit,enemy},facing(unit,enemy))
    near(b.x,0);near(b.y,-Math.hypot(x-10,z-20)/reach)
  }
})
test('others keep their side on the radar',()=>{
  const enemy=foe(10,-40),forward=facing(unit,enemy)
  const [,right,behind]=blips({unit,enemy,others:[foe(40,20,3),foe(10,50,2)]},forward)
  near(right.x,30/reach);near(right.y,0);assert.ok(right.hostile)
  near(behind.y,30/reach);assert.ok(!behind.hostile)
})
test('a hidden enemy shows its direction but never its distance',()=>{
  const at=d=>blips({unit,enemy:foe(10,20-d)},0,()=>true)[0]
  for(const d of [5,40,119,200])assert.deepEqual(at(d),at(60))
  near(Math.hypot(at(40).x,at(40).y),1)
  // 아군은 가려지지 않고, 격파된 기체는 나오지 않는다.
  const ally=blips({unit,enemy:foe(10,-40),others:[foe(10,50,2)]},0,()=>true)[1]
  assert.ok(!ally.hidden&&Math.hypot(ally.x,ally.y)<1)
  assert.equal(blips({unit,enemy:{...foe(0,0),hp:0}},0).length,0)
})
test('the fire gauge shows ammunition, then the progress of a reload',()=>{
  const w={magazine:8,ticks:{reload:120}}
  assert.equal(fireGauge({ammo:6,reload:0},w),.75)
  assert.equal(fireGauge({ammo:0,reload:120},w),0);assert.equal(fireGauge({ammo:0,reload:30},w),.75)
})
test('protection is named before any other state',()=>{
  const u={hp:1,shield:0,rise:0,down:0,stun:0,state:'WalkIdle'}
  assert.equal(status(u),'지상');assert.equal(status({...u,stun:4}),'경직')
  assert.equal(status({...u,shield:60,stun:4}),'재출격 보호 1.0초');assert.equal(status({...u,hp:0,shield:9}),'격파')
})
test('the enemy plate never covers the radar or a button',()=>{
  const blocks=[{left:18,right:200,top:14,bottom:90,fixed:'down'},{left:565,right:649,top:10,bottom:94,fixed:''},{left:511,right:559,top:14,bottom:114,fixed:''},
    {left:471,right:524,top:309,bottom:362,fixed:'left'},{left:487,right:540,top:252,bottom:305,fixed:'left'},{left:529,right:582,top:211,bottom:264,fixed:'left'},{left:586,right:639,top:196,bottom:249,fixed:'left'},{left:570,right:649,top:276,bottom:355,fixed:'left'}]
  for(let x=200;x<660;x+=7)for(let y=-20;y<320;y+=7){
    const p=dodge(x,y,116,56,blocks,667)
    assert.ok(p.x>=0&&p.x+116<=667&&p.y>=0)
    for(const b of blocks)assert.ok(p.x+116<=b.left||p.x>=b.right||p.y+56<=b.top||p.y>=b.bottom,x+','+y)
  }
})
test('the plate goes below a small button rather than over the ring',()=>{
  const pause=[{left:412,right:460,top:66,bottom:114,fixed:''}]
  assert.deepEqual(dodge(302,87,116,57,pause,568,300),{x:302,y:115})
  assert.deepEqual(dodge(302,87,116,57,pause,568,200),{x:295,y:87})
})
test('small portrait enemy plate avoids the awakening button and both meters',()=>{
  const blocks=[{left:254,top:261,right:302,bottom:309},{left:54,top:333,right:266,bottom:375}]
  for(let y=200;y<400;y+=5){
    const p=fitPlate({x:196,y},116,70,blocks,320,568)
    assert.ok(p.x>=0&&p.x+116<=320&&p.y>=0&&p.y+70<=568)
    for(const b of blocks)assert.ok(p.x+116<=b.left||p.x>=b.right||p.y+70<=b.top||p.y>=b.bottom)
  }
})
test('respawn notice leaves room for the enemy timer in portrait and landscape',()=>{
  for(const [width,height,notice] of [[320,568,{left:64,right:256,top:226,bottom:256}],
    [844,390,{left:322,right:522,top:140,bottom:174}]]){
    const p=fitPlate({x:width/2-58,y:notice.top},116,70,[notice],width,height)
    assert.ok(p.y>=0&&p.y+70<=height)
    assert.ok(p.x+116<=notice.left||p.x>=notice.right||p.y+70<=notice.top||p.y>=notice.bottom)
  }
})
test('each button keeps its control, its name and a readable icon',()=>{
  const page=fs.readFileSync(new URL('../dist/v2/duel/index.html',import.meta.url),'utf8')
  for(const [id,name] of [['fire','사격'],['melee','근접'],['guard','가드'],['step','스텝'],['boost','부스트']])
    assert.equal(page.split('<button data-control="'+id+'" aria-label="'+name+'"><svg').length,2,id)
})
