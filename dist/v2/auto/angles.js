// 사진 칸마다 어느 쪽에서 찍는지 보여 주는 그림. 상자로 만든 로봇을 실제 카메라 자리에서 비춰 그리므로 방향이 틀리지 않는다.
// 로봇은 +z를 보고 서 있고 로봇의 오른팔은 -x에 있다. 상자는 [가운데, 크기, 종류]다.
const both=(x,...rest)=>[[[-x,...rest[0]],...rest.slice(1)],[[x,...rest[0]],...rest.slice(1)]]
const robot=[
  [[0,1.68,0],[.26,.26,.26],'part'],[[0,1.7,.14],[.2,.09,.03],'face'],
  ...both(.1,[1.88,.06],[.03,.18,.03],'part'),
  [[0,1.28,0],[.5,.46,.3],'part'],[[0,1.34,.17],[.3,.2,.05],'face'],
  [[0,1.3,-.24],[.36,.4,.16],'dark'],
  [[0,.96,0],[.34,.16,.24],'part'],
  ...both(.38,[1.4,0],[.2,.24,.28],'part'),...both(.44,[1.12,0],[.13,.3,.15],'dark'),...both(.47,[.84,.03],[.17,.3,.19],'part'),
  ...both(.15,[.72,0],[.17,.34,.2],'dark'),...both(.18,[.34,0],[.21,.44,.25],'part'),...both(.19,[.06,.07],[.22,.12,.42],'dark')
]
const corners=[0,1,2,3,4,5,6,7].map(i=>[i&1?1:-1,i&2?1:-1,i&4?1:-1])
// 면마다 바깥을 향한 축과 그 면의 네 꼭짓점
const sides=[0,1,2].flatMap(k=>[-1,1].map(s=>{
  const [u,v]=[0,1,2].filter(j=>j!==k),at=(a,b)=>corners.findIndex(c=>c[k]===s&&c[u]===a&&c[v]===b)
  return {k,s,loop:[at(-1,-1),at(1,-1),at(1,1),at(-1,1)]}
}))
const turn=(a,e)=>{
  const A=a*Math.PI/180,E=e*Math.PI/180,near=[Math.sin(A)*Math.cos(E),Math.sin(E),Math.cos(A)*Math.cos(E)]
  return {near,right:[Math.cos(A),0,-Math.sin(A)],up:[-Math.sin(A)*Math.sin(E),Math.cos(E),-Math.cos(A)*Math.sin(E)]}
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
function figure({a,e,at,zoom}){
  const {near,right,up}=turn(a,e),out=[]
  for(const [c,size,kind] of robot){
    // 뒤에서는 앞판이 몸에 가린다
    if(kind==='face'&&near[2]<-.01)continue
    const p=corners.map(q=>q.map((v,j)=>c[j]+v*size[j]/2-at[j]))
    for(const {k,s,loop} of sides)if(near[k]*s>.01)out.push({
      deep:dot(near,c),kind,light:k===1?'top':Math.abs(near[k])>.6?'':'low',
      d:'M'+loop.map(i=>(48+zoom*dot(right,p[i])).toFixed(1)+' '+(56-zoom*dot(up,p[i])).toFixed(1)).join('L')+'z'
    })
  }
  return out.sort((x,y)=>x.deep-y.deep).map(f=>`<path class="${[f.kind,f.light].join(' ').trim()}" d="${f.d}"/>`).join('')
}
// 구석의 위치표: 위에서 본 로봇(코가 앞)과 카메라가 설 자리. 화면 아래가 로봇의 앞이다.
function spot(a){
  const A=a*Math.PI/180,x=(80+10*Math.sin(A)).toFixed(1),y=(16+10*Math.cos(A)).toFixed(1)
  return `<circle class="ring" cx="80" cy="16" r="10"/><path class="me" d="M75.5 12.5h9L80 21z"/><circle class="eye" cx="${x}" cy="${y}" r="3.6"/>`
}
const draw=(view,mark)=>`<svg viewBox="0 0 96 112" aria-hidden="true">${figure(view)}<g class="spot">${mark}</g></svg>`
const body={e:10,at:[0,1,0],zoom:51},head={at:[0,1.56,0],zoom:98}
// 몸 사진은 정면부터 로봇의 오른쪽으로 45°씩 돈다. 아홉째는 바로 위이고 로봇의 앞이 화면 아래를 향한다.
export const turns=[0,1,2,3,4,5,6,7].map(i=>-45*i)
export const bodyAngles=[
  ...turns.map(a=>draw({...body,a},spot(a))),
  draw({a:0,e:90,at:[0,1,0],zoom:78},'<path class="way" d="M48 86v16m-5-5 5 5 5-5"/>')
]
export const rearAngles=[
  ...[180,210,150].map(a=>draw({...head,a,e:30},spot(a))),
  draw({...head,a:180,e:62},spot(180)+'<path class="way" d="M14 26V8m-5 5 5-5 5 5"/>')
]
export function angle(html){
  const box=document.createElement('i')
  box.className='angle'
  box.innerHTML=html
  return box
}
