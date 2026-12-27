// All comparisons share a single crop, without normalizing the models' sizes.
function imageCanvas({width,height,rgba}) {
  const canvas=document.createElement('canvas')
  canvas.width=width; canvas.height=height
  canvas.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0)
  return canvas
}

export function showEditor(canvas,photo,layer) {
  const {width,height,rgba,tags,mask,check}=photo
  if (canvas.width!==width) canvas.width=width
  if (canvas.height!==height) canvas.height=height
  const ctx=canvas.getContext('2d'), pixels=rgba.slice()
  if (layer==='mask' || layer==='glare') {
    for (let i=0;i<mask.length;i++) {
      const j=i*4
      if (layer==='glare' && check.highlights[i]) {
        pixels[j]=255; pixels[j+1]=10; pixels[j+2]=160
      } else if (layer==='mask' && !mask[i]) {
        pixels[j]=pixels[j]*.21+5
        pixels[j+1]=pixels[j+1]*.21+15
        pixels[j+2]=pixels[j+2]*.21+39
      }
    }
  }
  ctx.putImageData(new ImageData(pixels,width,height),0,0)
  if (layer!=='tags') return
  ctx.font='bold 13px monospace'; ctx.textAlign='center'
  for (const {id,corners} of tags) {
    const x=corners.reduce((a,p)=>a+p.x/4,0),y=corners.reduce((a,p)=>a+p.y/4,0)
    ctx.beginPath()
    for (const p of corners) ctx.lineTo(p.x,p.y)
    ctx.closePath()
    ctx.lineWidth=2; ctx.strokeStyle='#00deb4'; ctx.stroke()
    ctx.fillStyle='#082930'; ctx.fillRect(x-14,y-9,28,18)
    ctx.fillStyle='#82ffe1'; ctx.fillText(id,x,y+5)
  }
}

function region(photo,frames,fit) {
  const {width:w,height:h}=frames[0].close
  if (!fit) return [0,0,w,h]
  // Allow the user to inspect all source pixels in full view. In the
  // enlarged view ignore isolated ink and text at the edges of a mask.
  let x0=w,y0=h,x1=0,y1=0
  const xs=new Uint32Array(w),ys=new Uint32Array(h)
  let area=0
  const a=frames[0].close.rgba,b=frames[1].close.rgba
  for (let i=0;i<w*h;i++) {
    if (photo?.mask[i]) { xs[i%w]++; ys[Math.floor(i/w)]++; area++ }
    if (!a[i*4+3] && !b[i*4+3]) continue
    const x=i%w,y=Math.floor(i/w)
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
  }
  if (area) {
    function tail(hist,from,step) {
      let count=0
      for (let i=from;i>=0 && i<hist.length;i+=step) {
        count+=hist[i]
        if (count>area*.02) return i
      }
      return from
    }
    x0=Math.min(x0,tail(xs,0,1)); x1=Math.max(x1,tail(xs,w-1,-1))
    y0=Math.min(y0,tail(ys,0,1)); y1=Math.max(y1,tail(ys,h-1,-1))
  }
  if (x1<=x0 || y1<=y0) return [0,0,w,h]
  const side=Math.ceil(Math.max(x1-x0+1,(y1-y0+1)*.84)*1.13)
  return [Math.round((x0+x1-side)/2),Math.round((y0+y1-side/.84)/2),side,Math.round(side/.84)]
}

export function showFrames(photo,frames,fit) {
  const $=id=>document.getElementById(id)
  const crop=region(photo,frames,fit)
  function draw(name,image,rect) {
    const canvas=$(name)
    canvas.width=rect[2]; canvas.height=rect[3]
    canvas.getContext('2d').drawImage(imageCanvas(image),-rect[0],-rect[1])
  }
  $('reference').hidden=!photo
  $('close').classList.toggle('pair',!photo)
  $('fit').textContent=fit?'전체 보기':'기체 확대'
  if (photo) draw('source',photo,crop)
  for (const [i,{battle,close,iou}] of frames.entries()) {
    const n=i?17:9
    draw('close'+n,close,crop)
    draw('battle'+n,battle,[0,0,battle.width,battle.height])
    $('score'+n).textContent=n+'장'+(iou==null?'':' · IoU '+iou.toFixed(3))
  }
}
