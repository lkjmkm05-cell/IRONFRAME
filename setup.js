import {profileStart,profileDraft,syncProfile,groups,partIndex} from './profile.js'
import {draft,split,compile,labels,bones,colors,parts} from './kit.js'
const $=id=>document.getElementById(id)
export function setup(p,title,apply,index=-1){
 const view=index>=0,near=profileStart(index),sets=groups(index)
 const create=()=>profileDraft(p,draft(p),index)
 const layers=$('jointLayers')
 let group='all',pinned=false
 const visible=i=>sets[group].includes(i)
 const name=t=>near?t.replace(/^(왼쪽|오른쪽) /,''):t
 const dlg=$('setup'),cv=$('skeleton'),g=cv.getContext('2d')
 let d=p.rig&&(p.rig.profile??0)===(near?index:0)?structuredClone(p.rig):create(),stack=[],drag=false,last=null,seg,auto
 if(near&&p.rig&&!p.rig.profile){
  const prior=structuredClone(p.rig)
  prior.profile=index;syncProfile(prior);stack.push(prior)
  d.roles=prior.roles;d.paint=prior.paint.slice();d.mount=prior.mount.slice()
 }
 d.bend??=[1,1]
 const point=$('point'),part=$('part'),tools=$('tools')
 $('kitTitle').textContent=title
 cv.width=p.w;cv.height=p.h

 function chooseGroup(key){
  group=key;pinned=false
  point.replaceChildren(...sets[key].map(i=>new Option(name(labels[i]),i)))
  for(const b of layers.children)b.setAttribute('aria-pressed',b.dataset.set===key)
  render()
 }
 layers.onclick=e=>{if(e.target.dataset.set)chooseGroup(e.target.dataset.set)}
 part.replaceChildren(...[...parts,'자동 분할로 복구'].flatMap((label,i)=>partIndex(index,i)===i?[new Option(name(label),i)]:[]))
 $('hinges').hidden=view
 const bends=[$('bendL'),$('bendR')]
 const mounts=[$('mountA'),$('mountB')]
 const roles=[$('roleA'),$('roleB')]
 roles.forEach((e,i)=>{e.onchange=()=>{remember();d.roles??=[];d.roles[i]=e.value}})
 const edge=$('alignEdges'),borrow=$('borrow')
 function refreshOptions(){
  edge.setAttribute?.('aria-pressed',String(!!d.edges))
  edge.textContent='사진 경계 보정 '+(d.edges?'켜짐':'꺼짐')
  borrow.hidden=!view||+part.value<2||+part.value>=14
  borrow.value=d.borrow?.[+part.value]||'auto'
 }
 edge.onclick=()=>{remember();d.edges=!d.edges;auto=null;render()}
 borrow.onchange=()=>{remember();d.borrow??=[];d.borrow[+part.value]=borrow.value;render()}
 const sync=()=>{auto=null;roles.forEach((e,i)=>e.value=d.roles?.[i]||"auto");mounts.forEach((e,i)=>e.value=d.mount[i]);bends.forEach((e,i)=>e.value=d.bend[i])}
 sync()
 bends.forEach((e,i)=>e.onchange=()=>{remember();d.bend[i]=+e.value})
 mounts.forEach((e,i)=>{e.value=d.mount[i];e.onchange=()=>{remember();d.mount[i]=+e.value}})
 function remember(){stack.push(structuredClone(d));if(stack.length>10)stack.shift();$('undoKit').disabled=false}
 function render(){
 g.clearRect(0,0,p.w,p.h);g.drawImage(p.c,0,0)
 const r=p.w/(cv.clientWidth||350)
 if(tools.value==='cut'){
 refreshOptions()
 if(!auto)auto=split(p,{...d,paint:new Uint8Array(p.w*p.h)}).ids
 seg=auto
 const mask=g.createImageData(p.w,p.h)
 const palette=colors.map(c=>{const q=document.createElement('canvas').getContext('2d');q.fillStyle=c;q.fillRect(0,0,1,1);return q.getImageData(0,0,1,1).data})
 seg.forEach((id,i)=>{if(id){id=d.paint[i]?partIndex(index,d.paint[i]-1)+1:id;mask.data.set(palette[id-1],i*4);mask.data[i*4+3]=id===+part.value+1?212:98}})
 const q=document.createElement('canvas');q.width=p.w;q.height=p.h;q.getContext('2d').putImageData(mask,0,0)
 g.drawImage(q,0,0);$('swatch').style.background=colors[+part.value]||'#444'
 }else{
 for(const [i,j] of [...bones,[1,3],[1,11],[2,7],[2,15]]){
 if(!visible(i)||!visible(j))continue
 g.beginPath();g.moveTo(...d.joints[i]);g.lineTo(...d.joints[j]);g.strokeStyle='#102029';g.lineWidth=5*r;g.stroke();g.strokeStyle='#a5fbed';g.lineWidth=2*r;g.stroke()
 }
 for(const i of [...sets[group].filter(i=>i!==+point.value),+point.value]){
 const [x,y]=d.joints[i],active=i===+point.value
 g.beginPath();g.arc(x,y,r*(active?8:5),0,7);g.fillStyle=active?'#bafb59':'#fff';g.fill();g.lineWidth=r*2;g.strokeStyle='#101718';g.stroke()}
 }
 }
 function toggle(){
 const cut=tools.value==='cut'
 layers.hidden=cut;$('jointRow').hidden=cut;$('cutRow').hidden=!cut
 $('explain').textContent=cut?(view?'가려진 팔·다리는 부품을 골라 기본 사진으로 바꿀 수 있어. 직접 칠한 경계는 유지돼.':'부품을 골라 경계를 칠해 줘. 무장은 칠한 뒤 위치와 동작을 골라 줘. 자동은 A 사격, B 참격이고 하나면 둘 다 맡아.'):near?'보이는 쪽만 맞춰 줘. 반대쪽은 자동 연결돼. 점이 겹치면 팔이나 다리를 골라 줘.':'좌우는 사진 기준이야. 부위를 고르면 해당 관절만 보여. 목록에서 점을 고른 뒤 사진을 눌러 옮겨 줘.'
 render()
 }
 tools.value='joint';tools.onchange=toggle;point.onchange=()=>{pinned=true;render()};part.onchange=render
 $('undoKit').disabled=!stack.length
 $('undoKit').onclick=()=>{if(stack.length)d=stack.pop();d.bend??=[1,1];sync();$('undoKit').disabled=!stack.length;render()}
 $('resetKit').onclick=()=>{remember();d=create();sync();render()}
 function move(e,first){
 if(!drag)return
 const b=cv.getBoundingClientRect(),r=p.w/b.width,x=Math.min(p.w-1,Math.max(0,(e.clientX-b.left)*r)),y=Math.min(p.h-1,Math.max(0,(e.clientY-b.top)*p.h/b.height))
 if(tools.value==='joint'){
 if(first&&!pinned){
 let dist=16*r
 d.joints.forEach(([a,b],i)=>{if(!visible(i))return;const h=Math.hypot(a-x,b-y);if(h<dist||h===dist&&i===+point.value){dist=h;point.value=i}})
 }
 pinned=false;auto=null;d.joints[+point.value]=[x,y];syncProfile(d)
 }else{
 let R=+$('brush').value*r,[a,b]=last||[x,y],n=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)/R*2))
 for(let u=1;u<=n;u++){
 const cx=a+(x-a)*u/n,cy=b+(y-b)*u/n
 for(let j=Math.max(0,Math.floor(cy-R));j<=Math.min(p.h-1,cy+R);j++)
 for(let i=Math.max(0,Math.floor(cx-R));i<=Math.min(p.w-1,cx+R);i++)if((i-cx)**2+(j-cy)**2<=R*R)d.paint[j*p.w+i]=+part.value===parts.length?0:+part.value+1
 }
 last=[x,y]
 }
 render()
 }
 cv.onpointerdown=e=>{if(!e.isPrimary)return;cv.setPointerCapture(e.pointerId);remember();drag=true;last=null;move(e,true)}
 cv.onpointermove=e=>{if(e.isPrimary&&cv.hasPointerCapture(e.pointerId))move(e,false)};cv.onlostpointercapture=()=>drag=false
 $('kitError').textContent=''
 $('applyKit').onclick=()=>{
 syncProfile(d)
 const invalid=bones.findIndex(([i,j])=>Math.hypot(d.joints[i][0]-d.joints[j][0],d.joints[i][1]-d.joints[j][1])<p.bounds[3]*.014)
 if(invalid>=0){$('kitError').textContent=name(parts[invalid])+'의 양 끝 관절을 더 벌려 줘.';return}
 const result=compile(p,d),empty=result.slices.slice(0,14).findIndex(s=>!s)
 if(empty>=0&&(!view||empty<2)){$('kitError').textContent=parts[empty]+' 영역이 비어 있어. 관절이나 부품 색을 수정해 줘.';return}
 if(!view){
 for(const i of [3,11]){
 if(d.joints[i+4][1]>=d.joints[i+5][1]||d.joints[i+5][1]>=d.joints[i+6][1]){
 $('kitError').textContent=labels[i+5]+'을 고관절과 발목 사이에 놓아 줘.';return
 }
 }
 }
 if(d.joints[1][1]>=d.joints[2][1]){$('kitError').textContent='목을 골반보다 위에 놓아 줘.';return}
 p.rig=d;dlg.close();apply(result)
 }
 dlg.onclose=()=>{stack=[];auto=seg=null;cv.width=cv.height=1}
 dlg.showModal();chooseGroup('all');toggle()
}
