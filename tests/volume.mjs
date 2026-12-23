import assert from 'node:assert/strict'
import {scanSections,fitVolume,deckProfile,sideEdges} from '../dist/upper-volume.js'
import {bench,inspection} from '../dist/inspect.js'
import {portraitParts} from '../dist/template.js'
const rows=Array.from({length:40},(_,i)=>[.1,i<11?.72:.99])
const skin={rows,W:40,H:40},reflected={...skin,rows:rows.map(([l,r])=>[1-r,1-l])}
const r=scanSections([skin,null,skin]),l=scanSections([skin,null,null,null,null,null,reflected])
assert.deepEqual(r(.15),l(.15))
assert(r(.15)[0]<r(.65)[0])
assert.deepEqual(scanSections([skin])(.4),[0,0])
const p={w:240,h:180,bounds:[0,0,240,180],mask:Uint8Array.from({length:240*180},(_,i)=>+(i/240>30&&i/240<(Math.abs(i%240-120)<14?158:136)))}
const deck=deckProfile(p,false)
assert(deck>0)
assert.equal(deckProfile({...p,mask:p.mask.slice().reverse()},true),deck)
const m={side:true,x:120,neck:61,hip:105,floor:178}
const mask=Uint8Array.from(p.mask,(_,i)=>+(Math.abs(i%240-120)<(i/240>68?19:12)))
const edges=sideEdges({2:{p:{...p,mask},m}})
assert(edges.chest[2].some(v=>v<0))
const base=[0,14,89,0,-60,175,0,-188,77]
const a=base.slice()
fitVolume(a,0,'chest',201,175,[skin],{plan:{deck},edges:edges.chest})
assert(a[5]>a[2]&&a[5]>a[8])
const b=base.slice()
fitVolume(b,0,'chest',201,175,[skin],{volume:{match:0},plan:{deck},edges:edges.chest})
assert.deepEqual(b,base)
const parts=portraitParts({width:120,height:100,data:new Uint8ClampedArray(120*100*4).fill(225)})
const cfg={fit:{torso:350},...Object.fromEntries(parts.map(o=>[o.name,o]))}
const scene=bench(cfg,128)
for(const focus of ['head','chest','']){
 const side=scene.draw(1.57,0,focus).slice()
 assert(side.filter((v,i)=>i%4===3&&v===255).length>250)
 assert.notDeepEqual(side,scene.draw(0,1.57,focus))
}
scene.dispose()
const nodes={},node=()=>({children:[],setAttribute(){},append(...args){this.children.push(...args)},showModal(){this.open=true},close(){this.open=false;this.onclose()},getContext:()=>({putImageData(){}}),width:128,height:128})
const get=id=>nodes[id]??=node()
globalThis.document={createElement:node,getElementById:get}
globalThis.ImageData=class{}
let tick,saved
globalThis.requestAnimationFrame=fn=>{tick=fn;return 1}
inspection(()=>cfg,v=>saved=structuredClone(v))
get('volumeOpen').onclick();tick()
const slider=get('volumeFields').children[1].children[1]
slider.value=129;slider.oninput();tick()
get('volumeCancel').onclick()
assert(!saved&&!cfg.fit.volume)
get('volumeOpen').onclick();tick()
assert.equal(slider.value,100)
slider.value=119;slider.oninput();tick()
get('volumeSave').onclick()
assert.equal(saved.skull,119)
console.log('Height-aware fitting, mirrored sides, isolated rotation and draft / cancel / apply passed')
