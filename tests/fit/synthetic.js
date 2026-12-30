import {BufferGeometry,Float32BufferAttribute,Vector3} from '../../dist/t.js'
import {camera} from '../../dist/v2/auto9/orbit.js'
import {lens} from '../../dist/v2/auto9/lens.js'
import {silhouette} from '../../dist/v2/auto9/check.js'
import {shapedRobot,dimensions,keys} from '../../dist/v2/fit/shape.js'

// 치수별로 구간을 등분한 뒤 순서를 각자 섞어 한쪽 비율에 몰리지 않게 한다.
export function specimens(evaluation){
  let seed=evaluation?937453:36281
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const count=evaluation?12:6
  const set=Array.from({length:count},()=>({}))
  for(const key of keys){
    const [,min,max]=dimensions[key]
    const order=Array.from({length:count},(_,i)=>i)
    for(let i=count-1;i>0;i--){
      const j=Math.floor(random()*(i+1))
      const temp=order[i]
      order[i]=order[j]
      order[j]=temp
    }
    set.forEach((r,i)=>r[key]=min+(max-min)*(order[i]+.5)/count)
  }
  return set
}

export function photos(values,index){
  const {parts}=shapedRobot(values)
  const vertices=[],p=new Vector3()
  for(const group of Object.values(parts)){
    group.updateMatrixWorld(true)
    for(const mesh of group.children){
      const {attributes:{position},index}=mesh.geometry
      for(let i=0;i<(index?.count??position.count);i++){
        p.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
        vertices.push(...p.multiplyScalar(.5))
      }
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3))
  const width=512,height=512,focal=lens(width,height,32)
  return Array.from({length:9},(_,i)=>{
    const a=i+index*9
    const params=[.014*Math.cos(a),.016*Math.sin(3*a),Math.log(.62+.025*Math.cos(2*a)),
      i===8?0:-i*Math.PI/4+.035*Math.sin(a),i===8?Math.PI/2:.10+.045*Math.cos(a),.009*Math.sin(2*a)]
    const {matrix}=camera(params,focal,width,height)
    const view={width,height,matrix,focal}
    return {...view,mask:silhouette(geometry,view)}
  })
}

function summarize(rows){
  const groups=[[],[]]
  for(const {truth,result} of rows){
    for(const key of keys){
      if(result.reasons[key])continue
      const group=key.endsWith('Width')||key==='depth'?1:0
      groups[group].push(Math.abs(result.values[key]/truth[key]-1)*100)
    }
  }
  const [length,thickness]=groups.map(g=>({
    count:g.length,mean:g.length?g.reduce((sum,x)=>sum+x,0)/g.length:null,max:g.length?Math.max(...g):null
  }))
  const coverage=(length.count+thickness.count)/(keys.length*rows.length)
  return {length,thickness,coverage,pass:length.count>0&&thickness.count>0&&
    length.mean<=5&&length.max<=10&&thickness.mean<=10&&thickness.max<=20&&coverage>=.8}
}

export function metrics(rows){
  const accepted=rows.filter(row=>summarize([row]).pass).length
  return {...summarize(rows),accepted,total:rows.length}
}
