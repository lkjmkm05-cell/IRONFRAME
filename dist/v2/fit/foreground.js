// 단색 여백에서만 AI 전경에 맞닿은 고대비 영역을 따라간다.
// 가장자리 일부가 날개 등에 가려져도 행별 배경색이 흔들리지 않도록 한 색을 기준으로 삼는다.
export function completeForeground(view){
  const {width:w,height:h,rgba,mask}=view
  if(!rgba||view.audit?.unresolved)return view
  const border=Math.max(1,Math.floor(Math.min(w,h)*.02))
  function difference(j){
    const i=4*j
    return Math.max(Math.abs(rgba[i]-rgba[0]),Math.abs(rgba[i+1]-rgba[1]),Math.abs(rgba[i+2]-rgba[2]))
  }
  let samples=0,noise=0
  for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3){
    if(y>=border&&y<h-border&&x>=border&&x<w-border)continue
    samples++
    if(difference(y*w+x)>8)noise++
  }
  if(noise>samples*.02)return view

  const filled=mask.slice(),queue=new Int32Array(mask.length)
  let count=0
  for(let i=0;i<mask.length;i++)if(mask[i]&&difference(i)>=24)queue[count++]=i
  const seeds=count
  if(!seeds)return view
  const steps=[-1,1,-w,w]
  for(let i=0;i<count;i++){
    const j=queue[i]
    for(const step of steps){
      const k=j+step
      if(k<0||k>=mask.length||Math.abs(k%w-j%w)>1||filled[k]||difference(k)<24)continue
      queue[count++]=k
      filled[k]=1
    }
  }
  if(count<seeds*1.03||count>seeds*2.2)return view
  return {...view,mask:filled}
}
