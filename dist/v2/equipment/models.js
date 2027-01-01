import * as T from '../../t.js'

// 사진에서 잘라낸 상자와 같은 좌표계. +X가 칼끝, -X가 손잡이 쪽이다.
export function sample(type,kind='katana'){
  const sheath=type==='sheath'
  return {type,builtin:true,kind:sheath?'katana':kind,mesh:{box:{w:100,h:10}},
    adjust:{u:sheath?.015:kind==='saber'?.112:.167,v:.5,edgeU:.26,edgeV:.5,angle:0,scale:1,flip:false,turn:false,x:0,y:0,z:0}}
}
function beamSaber(){
  const group=new T.Group()
  function tube(a,b,r1,r2,color,emissive=0,opacity=1){
    const g=new T.CylinderGeometry(r2,r1,b-a,20)
    g.rotateZ(-Math.PI/2);g.translate((a+b)/2,0,0)
    const mat=new T.MeshStandardMaterial({color,emissive,metalness:emissive?0:.54,
      roughness:.32,transparent:opacity<1,opacity,depthWrite:opacity===1})
    group.add(new T.Mesh(g,mat))
  }
  // 뒤마개, 미끄럼 방지 링, 발광부와 방열구
  tube(-.5,-.475,.029,.035,0x98b1cf)
  tube(-.475,-.316,.03,.03,0x25304a)
  for(let x=-.46;x<-.32;x+=.024)tube(x,x+.007,.032,.032,0x62768c)
  tube(-.316,-.281,.036,.046,0xd6e5ed)
  tube(-.281,-.265,.046,.046,0x35263f,0xbc0e48)
  tube(-.265,-.236,.049,.039,0xb1c6db)
  tube(-.236,-.216,.033,.029,0x232638)
  // 동심 원뿔로 흰 심과 자홍색 외곽을 만든다.
  tube(-.223,.478,.016,.009,0xffccea,0xffafd8)
  tube(.478,.5,.009,0,0xffcedf,0xffaed8)
  tube(-.223,.5,.027,.014,0xff1676,0xff005c,.42)
  tube(-.223,.5,.039,.021,0xff0659,0xff0559,.12)
  return group
}

export function model(item){
  if(item.kind==='saber')return beamSaber()
  const group=new T.Group()
  function box(x,w,h,d,color,y=0){
    const g=new T.BoxGeometry(w,h,d)
    g.translate(x,y,0)
    group.add(new T.Mesh(g,new T.MeshStandardMaterial({color,metalness:.26,roughness:.38})))
  }
  if(item.type==='sheath'){
    box(0,1,.059,.041,0x263546)
    for(const x of [-.48,-.385,.47])box(x,.03,.066,.05,0xebad53)
    box(-.315,.10,.062,.044,0xb92e28)
  }else{
    box(-.374,.252,.037,.033,0x222638)
    for(let i=0;i<8;i++)box(-.482+i*.029,.011,.039,.036,0xe55036)
    box(-.25,.019,.108,.095,0xffb345)
    // 곡선을 따라 등과 밝은 날을 따로 낸다.
    for(const edge of [false,true]){
      const shape=new T.Shape()
      if(edge)shape.moveTo(-.246,-.022).quadraticCurveTo(.38,-.032,.5,.046).quadraticCurveTo(.415,-.019,-.246,-.009)
      else shape.moveTo(-.246,-.009).quadraticCurveTo(.415,-.019,.5,.046).quadraticCurveTo(.315,.013,-.246,.022)
      const g=new T.ExtrudeGeometry(shape,{depth:.014,bevelEnabled:false})
      g.translate(0,0,-.007)
      group.add(new T.Mesh(g,new T.MeshStandardMaterial({color:edge?0xffffff:0x9acfea,emissive:edge?0x87dcff:0x244462})))
    }
  }
  return group
}
