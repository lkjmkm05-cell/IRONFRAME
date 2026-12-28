import * as T from '../../t.js'

const tau = Math.PI * 2

// Bake the deck and all its paint into one texture. All coordinates here are
// arena units, so the amber boundary follows Motion's radius-22 clamp.
function deckTexture() {
  const size = 2048
  const canvas = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(size, size) : document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d', {alpha:false})
  c.translate(size/2,size/2)
  c.scale(size/52,size/52)
  const line = (x,y,w,h,color) => {
    c.fillStyle = color
    c.fillRect(x,y,w,h)
  }
  function arc(radius,width,color,a=0,b=tau) {
    c.beginPath()
    c.arc(0,0,radius,a,b)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function label(text,x,z,h,color) {
    c.save()
    c.translate(x,z)
    c.scale(.008*h,.01*h)
    c.font = 'bold 100px sans-serif'
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text,0,0)
    c.restore()
  }
  const underlay = c.createRadialGradient(-2,-1,0,0,0,26)
  underlay.addColorStop(0,'#405867')
  underlay.addColorStop(.46,'#344957')
  underlay.addColorStop(.79,'#293e4f')
  underlay.addColorStop(1,'#152633')
  line(-26,-26,52,52,underlay)
  for(let i=-26;i<26;i+=4) for(let j=-26;j<26;j+=4) {
    const k = Math.abs(i*5+j*3+i*j)%7
    line(i,j,4,4,'rgba(1,13,23,'+(k*.015)+')')
    // Recessed panels, bevels, captive fasteners and short centre notches.
    line(i,j,4,.046,'#0e192688')
    line(i,j,.046,4,'#0e192688')
    line(i,j+.05,4,.026,'#abc5cc30')
    line(i+.05,j,.026,4,'#abc5cc30')
    for(const dx of [.19,3.85]) for(const dz of [.19,3.85]) {
      line(i+dx,j+dz,.048,.048,'#0d1b2888')
    }
    line(i+1.88,j,.28,.04,'#8bb4c680')
    line(i,j+1.88,.04,.28,'#8bb4c680')
    if(k===2) {
      for(let n=0;n<6;n++) line(i+.31,j+.32+n*.08,.64,.035,'#1225348c')
    }
  }
  // Repeated survey rings; keep contrast modest under moving silhouettes.
  for(const r of [4.3,10.6,17.3]) {
    arc(r,.13,'#132936a0')
    arc(r-.095,.034,'#92bccc7a')
    arc(r+.10,.031,'#92bccc52')
    for(let i=0;i<8;i++){
      const a = tau*i/8
      arc(r,.088,'#72cede8c',a+.058,a+.56)
      arc(r,.084,'#8fb7be93',a-.038,a+.038)
    }
  }
  arc(2.68,.034,'#98bcc746')
  arc(6.3,.043,'#8bb3bf55')
  arc(15,.048,'#97bcc85e')
  for(let i=0;i<96;i++){
    c.save()
    c.rotate(i*tau/96)
    line(-.028,-10.49,.056,i%4===0?.34:.13,'#b4dae48e')
    if(i%2===0) line(-.03,-4.18,.06,i%6===0?.26:.10,'#b4dae46e')
    c.restore()
  }
  for(let i=0;i<8;i++){
    c.save()
    c.rotate(i*tau/8)
    for(const sign of [-1,1]){
      line(sign*1.24,-20,.045,6,'#7c9ca849')
      line(sign*1.24,-9.75,.045,2.15,'#7c9ca849')
      line(sign*.87,-8.6,.085,1.08,'#708b9580')
    }
    label('0'+(i+1),0,-8.08,1.12,'#a7c4cc68')
    label('SECTOR',0,-8.81,.28,'#a7c4cc87')
    if(i%2===0) {
      label('IF   /   64',0,-14,.62,'#a7c4cc70')
      for(let n=0;n<3;n++){
        line(-.45,-12.8+n*.26,.9,.077,'#8fc9d399')
      }
    }
    c.restore()
  }
  arc(23,2,'#12243175')
  arc(21.85,.035,'#fed09c8a')
  arc(22,.11,'#e6a865c2')
  arc(22.5,.035,'#c7966355')
  arc(23.59,.8,'#10243199')
  for(let i=0;i<144;i++) {
    c.save()
    c.rotate(i*tau/144)
    c.transform(1,0,-.45,1,-.45*22.27,0)
    line(-.15,-22.47,.30,.33,'#da925cb0')
    c.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function buildArena(scene) {
  const deck = new T.Mesh(new T.CircleGeometry(26,128),new T.MeshBasicMaterial({map:deckTexture()}))
  deck.rotation.x = -Math.PI/2
  scene.add(deck)
  scene.add(new T.HemisphereLight(0xf1faff,0xa8acbb,1.55))
  for(const [x,y,z,color,strength] of [[-6,9,5,0xffefd9,2.15],[5,5,-6,0x92dbff,2.55]]) {
    const light = new T.DirectionalLight(color,strength)
    light.position.set(x,y,z)
    scene.add(light)
  }

  // Each bucket is one instanced draw call for the full circumference.
  const steel=[], strips=[], lamps=[]
  for(let i=0;i<48;i++) {
    const angle=i*tau/48, s=Math.sin(angle), c=Math.cos(angle)
    function box(batch,r,y,x,w,h,d,color) {
      const transform = new T.Matrix4().makeRotationY(angle)
      transform.scale(new T.Vector3(w,h,d))
      transform.setPosition(c*x-s*r,y,-s*x-c*r)
      batch.push([transform,color])
    }
    // The near parapet stays below the following camera's line of sight.
    const k = Math.min(1,Math.max(0,(c+.26)*2.7))
    const h = .32 + k*(i%3===0 ? 2.22 : 1.38)
    box(steel,24.92,h/2,0,3.34,h,1.25,0x1b2c3b)
    box(steel,24.21,h*.55,0,3.16,h*.65,.26,0x394d5d)
    box(steel,24.86,h,0,3.15,.12,1.54,0x637789)
    box(strips,24.04,h*.72,0,2.60,.082,.13,0x69e8f6)
    box(strips,24.60,h+.073,0,2.60,.03,.09,0x66c9dc)
    box(lamps,23.54,.044,0,1.77,.038,.095,0x84f9ff)
    box(steel,23.99,.22,1.49,.30,.46,.65,0x384e5a)
    if(i%2===0) box(strips,23.94,.49,1.49,.22,.092,.35,0xffb364)
    const height=.6+k*(3.3+(i*13%11)*.67+(i%4===1?4:0))
    box(steel,28.6,height/2,0,3.58,height,4.5,0x162431)
    box(steel,26.22,height*.52,0,2.62,height*.89,.38,0x273a47)
    box(steel,26.12,height*.52,1.26,.19,height*.96,.65,0x425567)
    box(steel,28.6,height,0,3.6,.28,4.5,0x405362)
    if(k>.25){
      box(strips,25.98,height-.69,-.75,.095,.89,.09,0x86c3d2)
      for(let j=0;j<3;j++)box(steel,25.92,height-.71-j*.26,.32,1.32,.115,.25,0x0d1d2a)
      if(i%4===1)box(lamps,26.5,height+.28,0,.64,.17,.18,0xff653b)
    }
  }
  const cube=new T.BoxGeometry()
  const pulse = new T.MeshBasicMaterial()
  for(const [list,material] of [
    [steel,new T.MeshStandardMaterial({metalness:.27,roughness:.65})],
    [strips,new T.MeshBasicMaterial()],[lamps,pulse]
  ]){
    const mesh=new T.InstancedMesh(cube,material,list.length)
    list.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color))})
    scene.add(mesh)
  }
  return seconds=>pulse.color.setScalar(.73+.24*Math.cos(2.45*seconds))
}

// Small bevelled plates on each side of the armoured sensor housing. Merge
// colours into vertices once and share the two buffers across all spawns.
function makeDrone() {
  const group=new T.Group()
  const hull={position:[],normal:[],color:[]},lights={position:[],normal:[],color:[]}
  const oct=new T.Shape()
  oct.moveTo(-.50,-.29)
  for(const [x,y] of [[-.29,-.50],[.29,-.50],[.50,-.29],[.50,.29],[.29,.50],[-.29,.50],[-.50,.29]])oct.lineTo(x,y)
  oct.closePath()
  const plate=new T.ExtrudeGeometry(oct,{depth:.84,bevelThickness:.065,bevelSize:.04,bevelSegments:1}).center()
  const box=new T.BoxGeometry(), jet=new T.CylinderGeometry(.5,.18,1,8)
  function add(batch,geo,color,x,y,z,w,h,d,rz=0,rx=0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    g.scale(w,h,d).rotateX(rx).rotateZ(rz).translate(x,y,z)
    const {position,normal}=g.attributes
    const col=new T.Color(color)
    batch.position.push(...position.array)
    batch.normal.push(...normal.array)
    for(let i=0;i<position.count;i++)batch.color.push(col.r,col.g,col.b)
    g.dispose()
  }
  const base=0x241d29, trim=0x536071, red=0xd62e22, copper=0xff562b, hot=0xffb254
  add(hull,plate,base,0,0,0,1.56,1.04,1.19)
  add(hull,plate,red,0,.16,.04,1.48,.84,1.18)
  add(hull,plate,copper,0,.39,-.13,.75,.5,1.01)
  add(hull,plate,base,0,.12,.62,1.25,.53,.16)
  add(lights,plate,0xff230c,0,.13,.72,1.08,.275,.08)
  add(lights,box,0xffedd3,0,.15,.77,.65,.103,.04)
  add(hull,plate,trim,0,-.31,.61,.56,.18,.14)
  add(hull,box,base,0,.637,-.19,.34,.048,.46)
  add(lights,box,hot,0,.668,-.18,.2,.028,.32)
  add(lights,plate,0xff4020,0,.12,-.62,.89,.18,.12)
  for(const s of [-1,1]){
    add(hull,plate,trim,s*.78,0,0,.34,.47,.67)
    add(hull,plate,base,s*.94,.02,-.03,.43,1.18,.82,-s*.34)
    add(hull,plate,red,s*1.02,.18,0,.32,1.23,.94,-s*.34)
    add(hull,plate,copper,s*1.11,.51,0,.37,.51,.95,-s*.34)
    add(hull,box,base,s*1.07,.34,.48,.31,.14,.07,-s*.34)
    add(lights,box,hot,s*1.08,.34,.525,.21,.07,.03,-s*.34)
    add(hull,plate,base,s*.56,-.45,.29,.31,.31,1.17)
    add(hull,plate,trim,s*.56,-.45,.80,.25,.25,.27)
    add(lights,plate,0xff5621,s*.56,-.45,.95,.15,.15,.06)
    add(lights,jet,0xff5a21,s*.75,-.69,-.055,.28,.41,.38,-s*.29)
    add(lights,jet,0xffd49f,s*.795,-.60,-.05,.31,.24,.42,-s*.29)
  }
  for(const g of [plate,box,jet])g.dispose()
  for(const [batch,material] of [
    [hull,new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.26})],
    [lights,new T.MeshBasicMaterial({vertexColors:true})]
  ]){
    const g=new T.BufferGeometry()
    for(const name of Object.keys(batch))g.setAttribute(name,new T.Float32BufferAttribute(batch[name],3))
    group.add(new T.Mesh(g,material))
  }
  return group
}

let prototype
export function drone() {
  prototype ||= makeDrone()
  return prototype.clone()
}
