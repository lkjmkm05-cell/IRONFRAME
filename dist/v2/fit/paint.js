// 색을 얻은 판만 재질을 분리한다. 전환할 때는 복제한 재질의 색만 바꾼다.
// 기체 교체 시 view.replace가 현재 기체에 붙어 있는 복제본도 함께 해제한다.
export function paintRobot(parts,colors){
  const painted=[]
  // 사진에 없어 숨긴 부품은 색을 확인하지 못한 곳으로 세지 않는다.
  let total=0,count=0
  for(const group of Object.values(parts))for(const mesh of group.children){
    if(mesh.visible)total++
    const value=colors?.[mesh.userData.plate]?.hex
    if(!Number.isInteger(value)||value<0||value>0xffffff)continue
    if(mesh.visible)count++
    const base=mesh.material.color
    mesh.material=mesh.material.clone()
    const photo=mesh.material.color.setHex(value).clone()
    painted.push({color:mesh.material.color,photo,base})
  }
  // 사진의 노출은 알 수 없으므로 전체 밝기만 사용자가 고른다. 단계는 노출값(2배)이다.
  // 가장 밝은 채널이 1을 넘지 않게 판마다 제한해 색상이 바뀌지 않게 한다.
  function select(usePhoto,stops=0){
    for(const {color,photo,base} of painted){
      color.copy(usePhoto?photo:base)
      if(usePhoto)color.multiplyScalar(Math.min(2**stops,1/Math.max(photo.r,photo.g,photo.b,1e-6)))
    }
  }
  return {select,count,total}
}
