// 색을 얻은 판만 재질을 분리한다. 전환할 때는 복제한 재질의 색만 바꾼다.
// 기체 교체 시 view.replace가 현재 기체에 붙어 있는 복제본도 함께 해제한다.
export function paintRobot(parts,colors){
  const painted=[]
  let total=0
  for(const group of Object.values(parts))for(const mesh of group.children){
    total++
    const value=colors?.[mesh.userData.plate]?.hex
    if(!Number.isInteger(value)||value<0||value>0xffffff)continue
    const base=mesh.material.color
    mesh.material=mesh.material.clone()
    const photo=mesh.material.color.setHex(value).clone()
    painted.push({color:mesh.material.color,photo,base})
  }
  function select(usePhoto){
    for(const {color,photo,base} of painted)color.copy(usePhoto?photo:base)
  }
  return {select,count:painted.length,total}
}
