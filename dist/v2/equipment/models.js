import * as T from '../../t.js'

// 사진에서 잘라낸 상자와 같은 좌표계. +X가 칼끝, -X가 손잡이 쪽이다.
export function sample(type){
  const sheath=type==='sheath'
  return {type,builtin:true,kind:'katana',mesh:{box:{w:100,h:10}},
    adjust:{u:sheath?.015:.105,v:.5,edgeU:.232,edgeV:.5,angle:0,scale:1,flip:false,turn:false,x:0,y:0,z:0}}
}
export function model(item){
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
    box(-.387,.226,.043,.033,0x222638)
    for(let i=0;i<7;i++)box(-.479+i*.029,.011,.046,.036,0xe55036)
    box(-.284,.026,.117,.105,0xffb345)
    // 곡선을 따라 등과 밝은 날을 따로 낸다.
    for(const edge of [false,true]){
      const shape=new T.Shape()
      if(edge)shape.moveTo(-.27,-.022).quadraticCurveTo(.38,-.032,.5,.063).quadraticCurveTo(.415,-.019,-.27,-.009)
      else shape.moveTo(-.27,-.009).quadraticCurveTo(.415,-.019,.5,.063).quadraticCurveTo(.315,.013,-.27,.022)
      const g=new T.ExtrudeGeometry(shape,{depth:.014,bevelEnabled:false})
      g.translate(0,0,-.007)
      group.add(new T.Mesh(g,new T.MeshStandardMaterial({color:edge?0xffffff:0x9acfea,emissive:edge?0x87dcff:0x244462})))
    }
  }
  return group
}
