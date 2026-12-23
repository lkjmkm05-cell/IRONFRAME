// A photographed surface belongs to the user, even when a previous save
// also carries a procedural family or a per-part preset.
export function photographed(name,opt){
 const shape=opt?.shape
 return (name==='head'||name==='chest')&&!!shape?.skin&&!shape.skin.template&&shape.paths?.[0]?.length>=3
}
export function photoOptions(name,opt){
 if(!photographed(name,opt))return opt
 const shape=opt.shape
 if(shape.sourceSize)return {...opt,form:'source'}
 const {W,H}=shape.skin,r=W/H,head=name==='head'
 const height=head?Math.max(98,Math.min(157,137/Math.sqrt(r))):Math.max(125,Math.min(228,210/Math.sqrt(r)))
 const width=Math.max(head?80:166,Math.min(head?235:335,height*r))
 return {...opt,form:'source',shape:{...shape,sourceSize:[width,height]}}
}
