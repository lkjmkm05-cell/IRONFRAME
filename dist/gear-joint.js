// Coordinates are relative to the visible crop, before any pose rotation.
export function jointFor(key,g,fit){
 const wing=key.startsWith('wing'),hand=key.startsWith('fist')
 const sign=key.endsWith('-1')?1:-1
 const dorsal=wing||key.startsWith('back')||key.startsWith('cap')&&(g.anchor==='back'||g.inset&&g.anchor!=='shoulder')
 const back=key==='chest',arm=key.startsWith('lower')
 const h=g.size,aspect=g.shape.box[2]/g.shape.box[3]
 const w=wing||hand?h*aspect:Math.max(35,Math.min(440,h*(g.shape.autoFit?.[0]||aspect)))
 const offset=dorsal?(fit.span||150)-40:g.inset?-40:arm?58+w*.32:64+w*.34
 const pivot=g.pivot||(wing?[sign<0?.92:.08,.56]:hand?[.5,.2]:[.5,0])
 const x=(hand||back?0:sign*(wing?g.rootX??(fit.span||150)*.62:offset))+(g.shift||0)
 const y=(hand?-38:wing?g.rootY??-70:h*(arm?.25:back?.65:.49)-(dorsal?95:0))+(g.lift||0)
 const z=(hand?16:wing?-48:back?-142:dorsal?-95:g.inset?-103:arm?34:-62)+(g.depth||0)
 return {parent:dorsal?'chest':key,pivot,w,h,x,y,z,spread:wing?sign*(g.deploy??12):0}
}
