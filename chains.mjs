import assert from 'node:assert/strict'
import {forge} from '../dist/forge.js'
import {Vector3} from '../dist/t.js'
import {createLink,angleFor,linkSize,descendants} from '../dist/chains.js'
const shape={box:[0,0,32,80],paths:[[[0,0],[1000,0],[1000,1000],[0,1000]]],skin:{W:32,H:80,rgba:new Uint8Array(32*80*4).fill(255)}}
const links=[]
for(const [i,axis] of ['x','y','z'].entries()){
 const n=createLink(links,shape,i?'link'+i:'lower1')
 links.push({...n,axis,pivot:[.32,.15],tip:[.84,.89],motion:['stride','strike','wing'][i]})
}
assert.equal(descendants(links,'link1').size,3)
const cfg={links:links.slice().reverse(),photoOnly:true,fit:{}},unitConfig=structuredClone(cfg).links,unit=forge({...cfg,links:unitConfig})
const parts=links.map(n=>unit.root.getObjectByName(n.id))
assert(parts.every(Boolean))
for(let j=0;j<96;j++){
 const t=j*.13
 unit.update({state:{bearing:t,t,pace:1,phase:t*3,fall:0,hit:0,dash:.5,attack:j/96},arms:[{k:-1,b:0,shoulder:{xyz:[0,300,10]},elbow:{xyz:[20,180,10]},wrist:{xyz:[10,60,100*Math.sin(t)]}}],legs:[],center:0,lean:0,mirror:1,torso:350,near:1,slash:0})
 unit.root.updateMatrixWorld(true)
 for(let k=0;k<2;k++){
  const a=links[k],[w,h]=linkSize(a)
  const tip=parts[k].localToWorld(new Vector3(w*(a.tip[0]-a.pivot[0]),h*(a.pivot[1]-a.tip[1]),0))
  assert(tip.distanceTo(parts[k+1].getWorldPosition(new Vector3()))<1e-6)
 }
}
assert(unit.reviseLinks([{...unitConfig[0],angle:60},...unitConfig.slice(1)]))
assert(!unit.reviseLinks([{...unitConfig[0],size:300},...unitConfig.slice(1)]))
unit.dispose()
assert(angleFor(links[1],{attack:.5})>0)
const cycle=forge({...cfg,links:[{...links[0],parent:'link3'},...links.slice(1)]})
assert(!cycle.root.getObjectByName('link1'));cycle.dispose()
console.log('Three joint axes, out-of-order chain, unarmored base, 96 poses, cycle rejected')
