import assert from 'node:assert/strict'
import {forge} from '../dist/forge.js'
const skin={W:8,H:8,rgba:new Uint8Array(256).fill(255),flip:false}
const shape={skin,box:[0,0,8,8],paths:[[[0,0],[300,0],[500,600],[700,0],[1000,0],[1000,1000],[0,1000]]]}
const item={shape,size:240,lift:0,angle:9}
const unit=forge({fit:{span:180},gear:{cap1:{...item,inset:true},'cap-1':{...item,inset:true,anchor:'shoulder'},back1:item,'back-1':item}})
function pose(raise){
 const arms=[-1,1].map(k=>({k,b:0,shoulder:{xyz:[k*180,300,0]},elbow:{xyz:[k*180,150,raise]},wrist:{xyz:[k*180,0,raise]}}))
 unit.update({arms,legs:[],state:{bearing:0,t:0,fall:0,debris:0,dash:0,hit:0},center:0,lean:raise/1200,mirror:1,torso:360,near:1,slash:0})
 unit.root.updateMatrixWorld(true)
 const local=k=>unit.pieces.chest.matrixWorld.clone().invert().multiply(unit.root.getObjectByName('gear-'+k).matrixWorld).elements
 return ['cap1','back1','back-1','cap-1'].map(local)
}
const a=pose(0),b=pose(350)
a.forEach((row,i)=>assert.equal(row.every((x,j)=>Math.abs(x-b[i][j])<1e-6),i!==3))
const p=unit.root.getObjectByName('gear-back1').geometry.attributes.position
for(let i=0;i<p.count;i+=3){
 const x=[0,1,2].reduce((s,n)=>s+p.getX(i+n),0)/3,y=[0,1,2].reduce((s,n)=>s+p.getY(i+n),0)/3
 assert(!(Math.abs(x)<18&&y>-60),'fork must stay open')
}
unit.dispose()
