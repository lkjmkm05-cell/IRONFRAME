import assert from 'node:assert/strict'
import {setup} from '../dist/setup.js'
import {draft,split,compile} from '../dist/kit.js'
import {profileDraft,groups,profileStart} from '../dist/profile.js'
const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},{get:(o,k)=>o[k]||(()=>{})})
const elements={}
globalThis.Option=class{constructor(text,value){this.text=text;this.value=value}}
globalThis.document={createElement:()=>({getContext:()=>ctx}),getElementById:id=>elements[id]??={
 children:[],value:'',clientWidth:200,getContext:()=>ctx,replaceChildren(...opts){this.options=opts;this.value=opts[0].value},
 showModal(){},close(){},setPointerCapture(){},hasPointerCapture(){return true},getBoundingClientRect:()=>({left:0,top:0,width:200,height:400})
}}
for(const view of [2,6]){
 const p={w:200,h:400,bounds:[22,10,165,380],mask:new Uint8Array(80000),raw:{data:new Uint8ClampedArray(320000)}}
 for(let y=10;y<390;y++)p.mask.fill(1,y*200+65,y*200+135)
 const d=profileDraft(p,draft(p),view),near=profileStart(view),far=14-near
 assert.equal(groups(view).all.length,11)
 assert.equal(groups(0).all.length,19)
 const {count}=split(p,d)
 const c=compile(p,d)
 for(let i=2;i<8;i++){assert.ok(c.slices[i]);assert.equal(c.slices[i],c.slices[i+6]);assert.ok(!count[i]||!count[i+6])}
 let saved
 setup(p,'test',v=>saved=v,view)
 const {point,jointLayers,skeleton,undoKit,applyKit}=elements
 assert.equal(point.options.length,11)
 const layer=set=>jointLayers.onclick({target:{dataset:{set}}})
 const place=(i,x,y)=>{point.value=i;point.onchange();skeleton.onpointerdown({isPrimary:true,pointerId:1,clientX:x,clientY:y});skeleton.onlostpointercapture()}
 layer('arms');assert.equal(point.options.length,4)
 place(near+2,100,213)
 layer('legs');assert.equal(point.options.length,4)
 place(near+4,100,213)
 layer('arms')
 skeleton.onpointerdown({isPrimary:true,pointerId:1,clientX:100,clientY:213})
 skeleton.onpointermove({isPrimary:true,pointerId:1,clientX:82,clientY:204})
 skeleton.onlostpointercapture()
 place(near+2,88,209);undoKit.onclick();applyKit.onclick()
 assert.deepEqual(saved.j[near+4],[100,213])
 assert.deepEqual(saved.j[near+2],[82,204])
 for(let i=0;i<8;i++)assert.deepEqual(saved.j[near+i],saved.j[far+i])
 console.log('OK',view,'overlap, layer selection, undo, sync, shared slices')
}
